const { handleError } = require('./errorHandler');
const { validateEntry, monthRange, UUID } = require('./finance');

/**
 * Supabase CRUD Factory — generates standard getAll/create/update/delete handlers
 * for any Supabase table. Eliminates duplicated controller code.
 *
 * @param {string} tableName - Supabase table name
 * @param {string} resourceName - Human-readable name for error messages
 * @param {Object} config
 * @param {string[]} config.fields - Allowed fields for create/update
 * @param {string[]} config.requiredFields - Fields required for create
 * @param {Object} config.fieldMap - MongoDB to Supabase field name mapping
 */
const createSupabaseCRUD = (tableName, resourceName, { fields, requiredFields, fieldMap = {} }) => {
  const kind = { income_entries: 'income', expenses: 'expense', borrows: 'borrow', lends: 'lend' }[tableName];
  const fieldSet = new Set(fields);
  const requiredSet = new Set(requiredFields);

  // Helper to map field names (camelCase to snake_case)
  const toDbField = (field) => fieldMap[field] || field;

  /**
   * GET all records for the authenticated user, with optional month/year filter.
   */
  const getAll = async (req, res) => {
    try {
      const { supabaseAdmin } = require('../config/supabase');
      const { month, year } = req.query;

      const { allRows } = require('../services/financeData');
      const data = await allRows(() => {
        let query = supabaseAdmin.from(tableName).select('*').eq('user_id', req.user.id)
          .order('date', { ascending: false }).order('id');
        if (month && year) {
          const { start, end } = monthRange(month, year);
          query = query.gte('date', start).lte('date', end);
        }
        return query;
      });

      // Map snake_case back to camelCase for API compatibility
      const mapped = data.map((row) => mapToApi(row, fieldMap));
      res.json(mapped);
    } catch (error) {
      handleError(res, error, resourceName);
    }
  };

  /**
   * POST create a new record.
   */
  const create = async (req, res) => {
    try {
      const { supabaseAdmin } = require('../config/supabase');

      let payload;
      try { payload = validateEntry(kind, req.body); }
      catch (e) { return res.status(400).json({ message: e.message }); }
      const { data, error } = await supabaseAdmin.rpc('create_financial_entry', {
        p_user: req.user.id, p_kind: kind, p_payload: payload, p_key: req.body.clientEntryId || null,
      });
      if (error) throw error;

      res.status(201).json(mapToApi(data, fieldMap));
    } catch (error) {
      handleError(res, error, resourceName);
    }
  };

  /**
   * PUT update a record by ID.
   */
  const queuedMutation = async (req, res, method) => {
    if (!req.body?.operationId) return false;
    if (!UUID.test(req.params.id) || !UUID.test(req.body.operationId) || !Number.isSafeInteger(req.body.baseRevision)) {
      res.status(400).json({ message: 'A valid operation ID and base revision are required' }); return true;
    }
    const { supabaseAdmin } = require('../config/supabase');
    const payload = method === 'put' ? validateEntry(kind, req.body, true) : {};
    const { data, error } = await supabaseAdmin.rpc('mutate_financial_entry', {
      p_user: req.user.id, p_kind: kind, p_id: req.params.id, p_operation: req.body.operationId,
      p_revision: req.body.baseRevision, p_method: method, p_payload: payload,
    });
    if (error) throw error;
    if (data.conflict) res.status(409).json({ message: 'This entry changed in the cloud. Review your saved change.', current: mapToApi(data.current, fieldMap) });
    else res.json(method === 'delete' ? data : mapToApi(data, fieldMap));
    return true;
  };
  const update = async (req, res) => {
    try {
      if (await queuedMutation(req, res, 'put')) return;
      const { supabaseAdmin } = require('../config/supabase');

      if (!UUID.test(req.params.id)) return res.status(400).json({ message: 'Invalid record ID' });
      let validated;
      try { validated = validateEntry(kind, req.body, true); }
      catch (e) { return res.status(400).json({ message: e.message }); }
      // Build update from allowed fields only
      const updateFields = {};
      for (const field of fieldSet) {
        if (validated[field] !== undefined) {
          const dbField = toDbField(field);
          updateFields[dbField] = field === 'amount' ? parseFloat(validated[field]) : validated[field];
        }
      }

      const { data, error } = await supabaseAdmin
        .from(tableName)
        .update(updateFields)
        .eq('id', req.params.id)
        .eq('user_id', req.user.id)
        .select()
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          return res.status(404).json({ message: `${resourceName} not found` });
        }
        throw error;
      }

      res.json(mapToApi(data, fieldMap));
    } catch (error) {
      handleError(res, error, resourceName);
    }
  };

  /**
   * DELETE a record by ID.
   */
  const remove = async (req, res) => {
    try {
      if (await queuedMutation(req, res, 'delete')) return;
      const { supabaseAdmin } = require('../config/supabase');

      const { data, error } = await supabaseAdmin
        .from(tableName)
        .delete()
        .eq('id', req.params.id)
        .eq('user_id', req.user.id)
        .select()
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          return res.status(404).json({ message: `${resourceName} not found` });
        }
        throw error;
      }

      res.json({ message: `${resourceName} deleted successfully` });
    } catch (error) {
      handleError(res, error, resourceName);
    }
  };

  const getOne = async (req, res) => {
    try {
      if (!UUID.test(req.params.id)) return res.status(400).json({ message: 'Invalid record ID' });
      const { supabaseAdmin } = require('../config/supabase');
      const { data, error } = await supabaseAdmin.from(tableName).select('*').eq('id', req.params.id).eq('user_id', req.user.id).single();
      if (error) throw error;
      res.json(mapToApi(data, fieldMap));
    } catch (error) { handleError(res, error, resourceName); }
  };
  return { getAll, getOne, create, update, remove };
};

/**
 * Maps database snake_case fields to API camelCase + adds _id alias for id
 */
const mapToApi = (row, fieldMap = {}) => {
  if (!row) return null;
  
  const reverseMap = {};
  for (const [camel, snake] of Object.entries(fieldMap)) {
    reverseMap[snake] = camel;
  }

  const result = { _id: row.id }; // MongoDB compatibility
  
  for (const [key, value] of Object.entries(row)) {
    if (key === 'id') continue; // Already added as _id
    
    // Convert snake_case to camelCase
    const camelKey = reverseMap[key] || key.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    result[camelKey] = value;
  }
  
  return result;
};

module.exports = { createSupabaseCRUD, mapToApi };
