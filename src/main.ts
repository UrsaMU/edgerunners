// Main entry point for edgerunners
// getConfig from @ursamu/mush (same core as mu). Do not import
// getConfig from @ursamu/core separately — dual core can return
// undefined for game.layout and wipe boot templates.
import {
  mu,
  applyLayoutFromConfig,
  getConfig,
} from "@ursamu/mush";
import { edgerunnersFePlugin } from "./fe/index.ts";
import { installEdgerunnersLookCommand } from "./fe/look.ts";

const game = await mu(undefined, [edgerunnersFePlugin], {
  pluginsDir: "",
});

// Clear softcode layout templates so edgerunners' registered cyberpunk
// header / divider / footer handlers take effect in telnet mode.
applyLayoutFromConfig({});
installEdgerunnersLookCommand();

console.log(`${game.config.get("game.name")} main server is running!`);
