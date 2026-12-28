import { imageHandler } from '../server/image-proxy.js';
import { transport } from '../server/upstream.js';

export default { fetch: imageHandler(transport()) };
