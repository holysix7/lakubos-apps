import { storeContext } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { imageResponse } from "~/lib/images.server";
import type { Route } from "./+types/image";

export function loader({ context, params }: Route.LoaderArgs) {
  return imageResponse(getDb(), context.get(storeContext).id, params.id);
}
