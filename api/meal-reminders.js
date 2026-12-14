const connect = require('../server/database');
const { queue, deliver } = require('../server/reminders');

module.exports = queue.handleNodeCallback(async job => {
  await connect();
  await deliver(job);
});
