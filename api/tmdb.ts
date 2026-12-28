import { movieHandler } from '../server/tmdb.js';
import { transport } from '../server/upstream.js';

export default {
  fetch: movieHandler(transport(), () => process.env.TMDB_API_KEY),
};
