process.env.NODE_ENV ??= 'test';
process.env.DATABASE_URL ??= 'postgresql://db_app:app_password@127.0.0.1:5432/qa_platform';
process.env.DATABASE_MIGRATOR_URL ??=
  'postgresql://db_migrator:migrator_password@127.0.0.1:5432/qa_platform';
process.env.DATABASE_ADMIN_URL ??= 'postgresql://postgres:postgres@127.0.0.1:5432/qa_platform';
process.env.DATABASE_URL_ADMIN ??= process.env.DATABASE_ADMIN_URL;
process.env.COOKIE_SECURE ??= 'false';
process.env.LOGIN_RATE_LIMIT ??= '100';
process.env.LOGIN_RATE_WINDOW_SECONDS ??= '60';
process.env.INVITE_RATE_LIMIT ??= '100';
process.env.INVITE_RATE_WINDOW_SECONDS ??= '60';
process.env.EXPOSE_INVITE_TOKEN_FOR_DEV ??= 'true';
process.env.WEB_ORIGIN ??= 'http://127.0.0.1:3000';
