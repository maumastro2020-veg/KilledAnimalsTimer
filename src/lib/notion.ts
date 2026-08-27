import { Client, isFullDatabase, isFullPage } from "@notionhq/client";
import type {
  PageObjectResponse,
  QueryDataSourceParameters,
  RichTextItemResponse,
} from "@notionhq/client/build/src/api-endpoints";

const notion = new Client({ auth: process.env.NOTION_API_KEY });

// Notion's API splits a database from its (usually single) data source;
// querying rows requires the data source id, not the database id from the URL.
async function getDataSourceId(databaseId: string): Promise<string> {
  const database = await notion.databases.retrieve({
    database_id: databaseId,
  });
  const dataSourceId = isFullDatabase(database)
    ? database.data_sources[0]?.id
    : undefined;
  if (!dataSourceId) {
    throw new Error(`No data source found for Notion database ${databaseId}`);
  }
  return dataSourceId;
}

const ACTIVE_ONLY: QueryDataSourceParameters["filter"] = {
  property: "Active",
  checkbox: { equals: true },
};

function queryDatabase(
  dataSourceId: string,
  sorts: QueryDataSourceParameters["sorts"],
) {
  return notion.dataSources.query({
    data_source_id: dataSourceId,
    filter: ACTIVE_ONLY,
    sorts,
  });
}

// Lets a Select property's own option order (editable in Notion via
// "Edit property" → drag to reorder) drive category/section ordering,
// instead of hardcoding it here.
async function getSelectOptionOrder(
  dataSourceId: string,
  propertyName: string,
): Promise<string[]> {
  const dataSource = await notion.dataSources.retrieve({
    data_source_id: dataSourceId,
  });
  const property = dataSource.properties[propertyName];
  if (property?.type !== "select") return [];
  return property.select.options.map((option) => option.name);
}

type NotionProperty = PageObjectResponse["properties"][string];

function getTitle(property: NotionProperty): string {
  if (property.type !== "title") return "";
  return property.title.map((t) => t.plain_text).join("");
}

function getRichText(property: NotionProperty): RichTextItemResponse[] {
  if (property.type !== "rich_text") return [];
  return property.rich_text;
}

function getSelect(property: NotionProperty): string | null {
  if (property.type !== "select") return null;
  return property.select?.name ?? null;
}

function getUrl(property: NotionProperty): string | null {
  if (property.type !== "url") return null;
  return property.url;
}

function getCheckbox(property: NotionProperty): boolean {
  if (property.type !== "checkbox") return false;
  return property.checkbox;
}

// Notion-hosted uploads return a presigned S3 URL that expires after a
// while; Notion reissues a fresh one on every API read, and our hourly
// revalidate keeps the page's copy from going stale for long.
function getFileUrl(property: NotionProperty): string | null {
  if (property.type !== "files") return null;
  const file = property.files[0];
  if (!file) return null;
  return file.type === "external" ? file.external.url : file.file.url;
}

function groupByOrderedKey<Item extends { groupKey: string }>(
  items: Item[],
  knownOrder: string[],
) {
  const extraKeys = [...new Set(items.map((item) => item.groupKey))].filter(
    (key) => !knownOrder.includes(key),
  );
  const order = [...knownOrder, ...extraKeys];

  return order
    .map((groupKey) => ({
      groupKey,
      items: items.filter((item) => item.groupKey === groupKey),
    }))
    .filter((group) => group.items.length > 0);
}

export type FaqCategory = {
  category: string;
  items: { question: string; answer: RichTextItemResponse[] }[];
};

export async function getFaqCategories(): Promise<FaqCategory[]> {
  const dataSourceId = await getDataSourceId(process.env.NOTION_FAQ_DATABASE_ID!);
  const [response, categoryOrder] = await Promise.all([
    queryDatabase(dataSourceId, [
      { property: "Order", direction: "ascending" },
      { timestamp: "created_time", direction: "ascending" },
    ]),
    getSelectOptionOrder(dataSourceId, "Category"),
  ]);

  const items = response.results
    .filter(isFullPage)
    .map((page) => ({
      question: getTitle(page.properties.Question),
      answer: getRichText(page.properties.Answer),
      groupKey: getSelect(page.properties.Category) ?? "Other",
    }))
    .filter((item) => item.question);

  return groupByOrderedKey(items, categoryOrder).map(
    ({ groupKey, items }) => ({
      category: groupKey,
      items: items.map(({ question, answer }) => ({ question, answer })),
    }),
  );
}

export type FuqItem = { question: string; answer: RichTextItemResponse[] };

export async function getFuqItems(): Promise<FuqItem[]> {
  const dataSourceId = await getDataSourceId(process.env.NOTION_FUQ_DATABASE_ID!);
  const response = await queryDatabase(dataSourceId, [
    { property: "Order", direction: "ascending" },
    { timestamp: "created_time", direction: "ascending" },
  ]);

  return response.results
    .filter(isFullPage)
    .map((page) => ({
      question: getTitle(page.properties.Question),
      answer: getRichText(page.properties.Answer),
    }))
    .filter((item) => item.question);
}

export type ResourceItem = {
  title: string;
  note: RichTextItemResponse[];
  thumbnail: string | null;
  link: string | null;
};

export type ResourceSection = {
  section: string;
  items: ResourceItem[];
};

export type ResourceData = {
  featured: ResourceItem[];
  sections: ResourceSection[];
};

export async function getResourceSections(): Promise<ResourceData> {
  const dataSourceId = await getDataSourceId(
    process.env.NOTION_RESOURCES_DATABASE_ID!,
  );
  const [response, sectionOrder] = await Promise.all([
    queryDatabase(dataSourceId, [
      { property: "Order", direction: "ascending" },
      { timestamp: "created_time", direction: "ascending" },
    ]),
    getSelectOptionOrder(dataSourceId, "Section"),
  ]);

  const items = response.results
    .filter(isFullPage)
    .map((page) => ({
      title: getTitle(page.properties.Title),
      note: getRichText(page.properties.Note),
      thumbnail: getFileUrl(page.properties.Thumbnail),
      link: getUrl(page.properties.Link),
      featured: getCheckbox(page.properties.Featured),
      groupKey: getSelect(page.properties.Section) ?? "Other",
    }))
    .filter((item) => item.title);

  const featured = items
    .filter((item) => item.featured)
    .map(({ title, note, thumbnail, link }) => ({ title, note, thumbnail, link }));

  const sections = groupByOrderedKey(items, sectionOrder).map(
    ({ groupKey, items }) => ({
      section: groupKey,
      items: items.map(({ title, note, thumbnail, link }) => ({
        title,
        note,
        thumbnail,
        link,
      })),
    }),
  );

  return { featured, sections };
}

export type FollowPerson = {
  title: string;
  note: RichTextItemResponse[];
  thumbnail: string | null;
  link: string | null;
};

export type FollowGroup = {
  group: string;
  people: FollowPerson[];
};

export type FollowData = {
  featured: FollowPerson[];
  groups: FollowGroup[];
};

export async function getWhoToFollowGroups(): Promise<FollowData> {
  const dataSourceId = await getDataSourceId(
    process.env.NOTION_WHOTOFOLLOW_DATABASE_ID!,
  );
  const [response, groupOrder] = await Promise.all([
    queryDatabase(dataSourceId, [
      { property: "Order", direction: "ascending" },
      { timestamp: "created_time", direction: "ascending" },
    ]),
    getSelectOptionOrder(dataSourceId, "Group"),
  ]);

  const items = response.results
    .filter(isFullPage)
    .map((page) => ({
      title: getTitle(page.properties.Name),
      note: getRichText(page.properties.Note),
      thumbnail: getFileUrl(page.properties.Thumbnail),
      link: getUrl(page.properties.Link),
      featured: getCheckbox(page.properties.Featured),
      groupKey: getSelect(page.properties.Group) ?? "Other",
    }))
    .filter((item) => item.title);

  const featured = items
    .filter((item) => item.featured)
    .map(({ title, note, thumbnail, link }) => ({ title, note, thumbnail, link }));

  const groups = groupByOrderedKey(items, groupOrder).map(
    ({ groupKey, items }) => ({
      group: groupKey,
      people: items.map(({ title, note, thumbnail, link }) => ({
        title,
        note,
        thumbnail,
        link,
      })),
    }),
  );

  return { featured, groups };
}
