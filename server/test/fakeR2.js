// Keep real SDK signing, replace only the network transport for object operations.
module.exports = function fakeR2(t) {
  Object.assign(process.env, {
    R2_ACCOUNT_ID: 'a'.repeat(32), R2_BUCKET_NAME: 'private-test',
    R2_ACCESS_KEY_ID: 'fixture', R2_SECRET_ACCESS_KEY: 'local-test-secret',
  });
  const objects = new Map();
  t.mock.method(require('../r2').config().client, 'send', async command => {
    const { Key, CopySource, CopySourceIfMatch, ContentType, Body } = command.input;
    switch (command.constructor.name) {
      case 'GetObjectCommand': {
        const item = objects.get(Key);
        if (!item) throw Object.assign(new Error('Missing'), { name: 'NoSuchKey' });
        return { Body: { transformToByteArray: async () => item.bytes }, ContentLength: item.bytes.length,
          ContentType: item.type, ETag: '"version"' };
      }
      case 'CopyObjectCommand': {
        const source = objects.get(CopySource.slice(command.input.Bucket.length + 1));
        if (!source || CopySourceIfMatch !== '"version"') throw new Error('Wrong copy source');
        objects.set(Key, source);
        break;
      }
      case 'PutObjectCommand': objects.set(Key, { bytes: Body, type: ContentType }); break;
      case 'DeleteObjectCommand': objects.delete(Key); break;
      default: throw new Error('Unexpected object command');
    }
    return {};
  });
  return objects;
};
