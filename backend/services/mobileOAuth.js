const crypto = require("crypto");
const { supabaseAdmin: db } = require("../config/supabase");
const hash = (value) => crypto.createHash("sha256").update(value).digest("hex");
exports.begin = async (req, res, next) => {
  try {
    if (!/^[A-Za-z0-9_-]{43}$/.test(req.query.challenge || ""))
      return res.status(400).json({ message: "A PKCE challenge is required" });
    const state = `mobile.${crypto.randomBytes(32).toString("base64url")}`;
    const { error } = await db
      .from("mobile_oauth_requests")
      .insert({
        state_hash: hash(state),
        challenge: req.query.challenge,
        expires_at: new Date(Date.now() + 10 * 60000).toISOString(),
      });
    if (error) throw error;
    require("passport").authenticate("google", {
      scope: ["profile", "email"],
      state,
      session: false,
    })(req, res, next);
  } catch (e) {
    next(e);
  }
};
exports.validateState = async (req, res, next) => {
  if (!String(req.query.state || "").startsWith("mobile.")) return next();
  try {
    const { data, error } = await db
      .from("mobile_oauth_requests")
      .select("state_hash")
      .eq("state_hash", hash(req.query.state))
      .gt("expires_at", new Date().toISOString())
      .is("code_hash", null)
      .maybeSingle();
    if (error || !data)
      return res
        .status(400)
        .json({ message: "Sign-in request expired. Try again." });
    next();
  } catch (e) {
    next(e);
  }
};
exports.redirect = async (req, res, next) => {
  if (!String(req.query.state || "").startsWith("mobile.")) return next();
  try {
    const code = crypto.randomBytes(32).toString("base64url");
    const { data, error } = await db
      .from("mobile_oauth_requests")
      .update({
        code_hash: hash(code),
        user_id: req.user.id,
        expires_at: new Date(Date.now() + 60000).toISOString(),
      })
      .eq("state_hash", hash(req.query.state))
      .is("code_hash", null)
      .select("state_hash")
      .maybeSingle();
    if (error || !data)
      return res.status(400).json({ message: "Sign-in request expired" });
    res.redirect(`finkartexpo://auth?code=${encodeURIComponent(code)}`);
  } catch (e) {
    next(e);
  }
};
exports.exchange = async (req, res, next) => {
  try {
    const { code, verifier } = req.body;
    if (
      !/^[A-Za-z0-9_-]{43}$/.test(code || "") ||
      !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier || "")
    )
      return res.status(400).json({ message: "Invalid sign-in code" });
    const challenge = crypto
      .createHash("sha256")
      .update(verifier)
      .digest("base64url");
    const { data: userId, error } = await db.rpc("consume_mobile_oauth_code", {
      p_hash: hash(code),
      p_challenge: challenge,
    });
    if (error || !userId)
      return res
        .status(400)
        .json({ message: "Sign-in code expired or already used" });
    const token = require("jsonwebtoken").sign(
      { id: userId },
      process.env.JWT_SECRET,
      { algorithm: "HS256", expiresIn: process.env.JWT_EXPIRE || "15d" },
    );
    res.json({ token });
  } catch (e) {
    next(e);
  }
};
