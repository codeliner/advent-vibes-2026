import {Query} from "@lib/types/message";
import {Query as Payload} from "./query";
import {ServiceRegistry} from "@lib/types/service-registry";
import {Ping} from "./ping";

export default async function resolve(query: Query<Payload>, services: ServiceRegistry): Promise<Ping> {
  return "pong";
}
