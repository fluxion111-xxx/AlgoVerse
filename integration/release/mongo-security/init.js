const fs = require("node:fs");
const database = db.getSiblingDB("LibreChatPOC");
const password = fs.readFileSync("/run/mongo-app/password", "utf8").trim();
if (!/^[a-f0-9]{64}$/.test(password)) throw new Error("MongoDB application credential is missing or invalid");
database.createUser({ user: "algoverse_arlo", pwd: password, roles: [{ role: "readWrite", db: database.getName() }] });
fs.writeFileSync("/data/db/.algoverse-auth-v1", "initialized\n", { flag: "wx", mode: 0o600 });
