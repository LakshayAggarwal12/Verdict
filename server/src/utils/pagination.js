export function parsePagination(query = {}, defaults = { page: 1, pageSize: 20, maxPageSize: 100 }) {
  const page = Math.max(1, Number.parseInt(query.page ?? defaults.page, 10) || defaults.page);
  const rawPageSize = Number.parseInt(query.pageSize ?? defaults.pageSize, 10) || defaults.pageSize;
  const pageSize = Math.min(defaults.maxPageSize, Math.max(1, rawPageSize));
  const offset = (page - 1) * pageSize;

  return { page, pageSize, offset, limit: pageSize };
}

export function formatPaginatedResponse(data, total, { page, pageSize }) {
  return {
    data,
    pagination: {
      page,
      pageSize,
      total: Number(total)
    }
  };
}
