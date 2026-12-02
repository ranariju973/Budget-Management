const { supabaseAdmin: db } = require("../config/supabase");
const { handleError } = require("../utils/errorHandler");
const { validDate, monthRange } = require("../utils/finance");
exports.history = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page) || 1),
      limit = Math.min(
        100,
        Math.max(1, Number.parseInt(req.query.limit) || 20),
      );
    let query = db
      .from("manual_transaction_history")
      .select("*", { count: "exact" })
      .eq("user_id", req.user.id);
    if (req.query.month || req.query.year) {
      const r = monthRange(req.query.month, req.query.year);
      query = query.gte("date", r.start).lte("date", r.end);
    }
    for (const [key, op] of [
      ["from", "gte"],
      ["to", "lte"],
    ])
      if (req.query[key]) {
        if (!validDate(req.query[key]))
          return res.status(400).json({ message: "Invalid date filter" });
        query = query[op]("date", req.query[key]);
      }
    if (req.query.recordType) {
      if (!['income', 'expense', 'borrow', 'lend'].includes(req.query.recordType))
        return res.status(400).json({ message: 'Invalid transaction type' });
      query = query.eq('record_type', req.query.recordType);
    }
    if (req.query.type && req.query.type !== "all") query = query.eq("type", req.query.type);
    if (req.query.q)
      query = query.ilike(
        "title",
        `%${String(req.query.q).replace(/[%_]/g, "")}%`,
      );
    const { data, error, count } = await query
      .order("date", { ascending: false })
      .order("occurred_at", { ascending: false, nullsFirst: false })
      .order("id")
      .range((page - 1) * limit, page * limit - 1);
    if (error) throw error;
    res.json({
      results: data,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
      },
    });
  } catch (e) {
    handleError(res, e, "Transaction history");
  }
};
