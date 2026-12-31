# Who sees into a room

`seesInto` in `src/core/terrain/rooms.ts` says whether somebody could see into the room that another is in: from the same room, from one that opens into it, or by a line through its entrance.
A tag over a person is shown only then.
It knows a room's one `entrance`, and not any other door that a building has.
