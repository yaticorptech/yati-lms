// The database name is the last part of the MongoDB address: mongodb://host:27017/aikit  or  mongodb+srv://…/aikit?options
// If the address has no name, 'aikit' is used.
export function dbNameFrom(uri) {
  const m = String(uri || '').split('?')[0].match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^/]+)\/?$/);
  return m ? decodeURIComponent(m[1]) : 'aikit';
}
