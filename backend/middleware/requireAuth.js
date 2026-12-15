// Blocks the request unless a user is logged in (session set by /api/auth/login).
function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({
      error: 'You must be logged in to do that.',
    });
  }

  return next();
}

module.exports = requireAuth;
