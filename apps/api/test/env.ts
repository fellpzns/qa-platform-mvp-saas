process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://db_app:db_app@127.0.0.1:5432/qa_test';
process.env.DATABASE_URL_ADMIN = 'postgresql://postgres:postgres@127.0.0.1:5432/qa_test';
process.env.COOKIE_SECURE = 'false';
process.env.LOGIN_RATE_LIMIT = '100';
process.env.LOGIN_RATE_WINDOW_SECONDS = '60';
process.env.SESSION_TTL_DAYS = '7';
process.env.WEB_ORIGIN = 'http://localhost:3000';
