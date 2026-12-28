import { expect, it } from "vitest";

import { quick, trackLength, type Playlist } from "./playlists";

it("met devant les playlists lancées en dernier", () => {
  const list = ["a", "b", "c"].map((uri): Playlist => ({ uri, name: uri, image: null, owner: null, tracks: 1 }));
  expect(quick(list, ["c", "supprimée", "b"]).map((p) => p.uri)).toEqual(["c", "b", "a"]);
  expect(quick(list, [])).toEqual(list);
});

it("écrit la durée d'un titre", () => {
  expect([201, 60, 5, 3725].map(trackLength)).toEqual(["3:21", "1:00", "0:05", "62:05"]);
});
