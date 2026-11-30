import {Query} from "@lib/types/message";
import {Query as Payload} from "./query";
import {ServiceRegistry} from "@lib/types/service-registry";
import {Now} from "./now";
import {SystemClock} from "@lib/system-clock/system-clock";
import {SERVICE_KEY_SYSTEM_CLOCK} from "../../services";

export default async function resolve(query: Query<Payload>, services: ServiceRegistry): Promise<Now> {
  const clock = services.get<SystemClock>(SERVICE_KEY_SYSTEM_CLOCK)

  return clock.now().toISOString();
}
