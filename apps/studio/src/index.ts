import { keepCutoutColors } from "@repo/video";
import { registerRoot } from "remotion";
import { Root } from "./Root";

keepCutoutColors(window);
registerRoot(Root);
