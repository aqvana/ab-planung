import IORedis from "ioredis";
import { env } from "./env";

let _client: IORedis | undefined;

export function redis(): IORedis {
  if (!_client) {
    _client = new IORedis(env().REDIS_URL, {
      maxRetriesPerRequest: 3,
      lazyConnect: false,
    });
  }
  return _client;
}
