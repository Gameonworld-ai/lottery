function errorHandler(err, req, res, next) {
  // eslint-disable-line no-unused-vars
  const status = err.status || 500;
  if (status >= 500) console.error('[error]', err);
  res.status(status).json({
    status: false,
    message: err.message || 'Internal server error',
    code: err.code || undefined,
  });
}

module.exports = errorHandler;
