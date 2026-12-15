const { MongoMemoryServer } = require("mongodb-memory-server");
const mongoose = require("mongoose");

let mongod;

async function connect() {
  mongod = await MongoMemoryServer.create();
  // MongoDB driver v7 loads `os` via dynamic import(), which Jest's CommonJS
  // runtime can't do without --experimental-vm-modules. Pass it explicitly.
  await mongoose.connect(mongod.getUri(), { runtimeAdapters: { os: require("os") } });
}

async function disconnect() {
  await mongoose.disconnect();
  await mongod.stop();
}

async function clearCollections() {
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    await collections[key].deleteMany({});
  }
}

module.exports = { connect, disconnect, clearCollections };
