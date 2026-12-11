import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';

export const router = Router();

const SORT_COLUMNS = {
  time: 's.final_reviewed_at',
  company: 'COALESCE(s.applicant_company_name, u.company_name)',
};

function dateOnly(value) {
  if (!value) return '';
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

function formatReportDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC',
  });
}

function daysRemaining(value) {
  if (!value) return '—';
  const endDate = new Date(`${dateOnly(value)}T00:00:00Z`);
  const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  const days = Math.ceil((endDate - today) / 86400000);
  if (days < 0) return `Expired ${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'} ago`;
  if (days === 0) return 'Ends today';
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

function warehouseLabel(type) {
  if (type === 'boi_approved') return 'BOI-approved';
  if (type === 'non_boi') return 'Non-BOI';
  return '—';
}

function parseSort(req) {
    const sortKey = SORT_COLUMNS[req.query.sortBy] ? req.query.sortBy : 'time';
    const column = SORT_COLUMNS[sortKey] || SORT_COLUMNS.time;
    const order = req.query.order === 'desc' ? 'DESC' : 'ASC';
    return { column, order };
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function buildReportQuery(req) {
  const { column, order } = parseSort(req);
  const filters = [];
  const params = [];
  const company = typeof req.query.company === 'string' ? req.query.company.trim() : '';
  const from = typeof req.query.from === 'string' ? req.query.from : '';
  const to = typeof req.query.to === 'string' ? req.query.to : '';

  if (company.length > 200) return { error: 'Company filter must be 200 characters or fewer.' };
  if (from && !isValidDate(from)) return { error: 'The from date must be a valid YYYY-MM-DD date.' };
  if (to && !isValidDate(to)) return { error: 'The to date must be a valid YYYY-MM-DD date.' };
  if (from && to && from > to) return { error: 'The from date must be on or before the to date.' };
  if (company) {
    params.push(`%${company}%`);
    filters.push(`COALESCE(s.applicant_company_name, u.company_name) ILIKE $${params.length}`);
  }
  if (from) {
    params.push(from);
    filters.push(`s.final_reviewed_at::date >= $${params.length}::date`);
  }
  if (to) {
    params.push(to);
    filters.push(`s.final_reviewed_at::date <= $${params.length}::date`);
  }

  return {
    sql: REPORT_QUERY(filters, `${column} ${order}`),
    params,
  };
}

const REPORT_QUERY = (filters, orderByClause) => `
  SELECT
    s.id,
    COALESCE(s.applicant_company_name, u.company_name) AS company_name,
    u.name AS company_contact,
    s.tin_number,
    s.goods_description,
    s.goods_types,
    s.other_goods,
    s.purpose_of_request,
    s.warehouse_type,
    s.warehouse_address,
    s.storage_start_date,
    s.storage_end_date,
    s.storage_duration_days,
    s.final_reviewed_at,
    s.final_officer_notes,
    s.remarks,
    fin.name AS final_officer_name,
    COALESCE((
      SELECT json_agg(json_build_object('id', d.id, 'original_name', d.original_name) ORDER BY d.uploaded_at)
      FROM documents d
      WHERE d.submission_id = s.id
    ), '[]') AS documents
  FROM submissions s
  JOIN users u       ON u.id = s.company_id
  LEFT JOIN users fin ON fin.id = s.final_officer_id
  WHERE s.status = 'approved'${filters.length ? ` AND ${filters.join(' AND ')}` : ''}
  ORDER BY ${orderByClause}
`;

// View approved requests, sorted by time or company
router.get('/approved', requireAuth, requireRole('admin', 'final_officer'), async (req, res) => {
  const reportQuery = buildReportQuery(req);
  if (reportQuery.error) return res.status(400).json({ error: reportQuery.error });
  const { rows } = await query(reportQuery.sql, reportQuery.params);
  res.json(rows);
});


// Download the same report as a CSV file
router.get(
  "/approved/download",
  requireAuth,
  requireRole("admin", "final_officer"),
  async (req, res) => {
    const reportQuery = buildReportQuery(req);
    if (reportQuery.error) return res.status(400).json({ error: reportQuery.error });
    const { rows } = await query(reportQuery.sql, reportQuery.params);

    const headers = [
      "Request",
      "Company",
      "TIN",
      "Goods",
      "Warehouse",
      "Approved storage period",
      "Days Remaining",
      "Approved On",
      "Final Officer",
      "Company contact",
      "Warehouse address",
      "Purpose of request",
      "Types of goods",
      "Final officer notes",
      "Remarks / special conditions",
      "Supporting documents",
    ];

    const csvEscape = (value) => {
      if (value === null || value === undefined) return "";
      const str = String(value);
      // Quote any field containing a comma, quote, or newline; double up internal quotes.
      if (/[",\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const lines = [headers.map(csvEscape).join(",")];
    for (const row of rows) {
      lines.push(
        [
          `TS-${String(row.id).padStart(6, '0')}`,
          row.company_name || '—',
          row.tin_number || '—',
          row.goods_description || '—',
          warehouseLabel(row.warehouse_type),
          row.storage_start_date || row.storage_end_date
            ? `${formatReportDate(row.storage_start_date)} – ${formatReportDate(row.storage_end_date)}`
            : '—',
          daysRemaining(row.storage_end_date),
          formatReportDate(row.final_reviewed_at),
          row.final_officer_name || '—',
          row.company_contact || '—',
          row.warehouse_address || '—',
          row.purpose_of_request || '—',
          [...(row.goods_types || []), row.other_goods].filter(Boolean).join(', ') || '—',
          row.final_officer_notes || '—',
          row.remarks || '—',
          (row.documents || []).map((document) => document.original_name).join('; ') || '—',
        ]
          .map(csvEscape)
          .join(",")
      );
    }
    const csv = `\uFEFF${lines.join("\r\n")}`;

    const dateStamp = new Date().toISOString().slice(0, 10);
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="approved-goods-report-${dateStamp}.csv"`
    );
    res.send(csv);
  }
);

export default router;

