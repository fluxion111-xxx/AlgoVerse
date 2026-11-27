// Docker initialization of a new empty P2-A database only.
db = db.getSiblingDB('LibreChatP2A');
db.createUser({ user: 'librechat_p2a', pwd: process.env.P2A_MONGO_APP_PASSWORD, roles: [{ role: 'readWrite', db: 'LibreChatP2A' }] });
