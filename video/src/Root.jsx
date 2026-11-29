import React from "react";
import { Composition } from "remotion";
import { HireDeck, FPS, TOTAL } from "./HireDeck.jsx";

export const Root = () => (
  <Composition id="HireDeck" component={HireDeck} durationInFrames={TOTAL} fps={FPS} width={1920} height={1080} />
);
