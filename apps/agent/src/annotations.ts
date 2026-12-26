// What each tool does to what is already there, for the client that shows it and for the person who
// lets it run: MCP's own hints. They say it, they don't enforce it: the gates are in the tools.
import type { ToolAnnotations } from "@modelcontextprotocol/sdk/types.js";

/** Only reads what is on this computer. */
const reads = (title: string): ToolAnnotations => ({
  title,
  readOnlyHint: true,
  openWorldHint: false,
});
/** Adds to a film's folder, and leaves what was there. */
const adds = (title: string): ToolAnnotations => ({
  title,
  readOnlyHint: false,
  destructiveHint: false,
});
/** Takes the place of what was made before in the same step, or drops what came from it. */
const replaces = (title: string): ToolAnnotations => ({
  title,
  readOnlyHint: false,
  destructiveHint: true,
});

export const ANNOTATIONS: Record<string, ToolAnnotations> = {
  get_film_craft: reads("Read how a film is written"),
  get_film_schema: reads("Read the fields of a film"),
  get_ideas: reads("Read ideas for a film"),
  get_reference: reads("Read a page already taken in"),
  read_component: reads("Read a component of the page"),

  start_film: adds("Start a film"),
  add_image: adds("Take in a picture"),
  add_video: adds("Take in a video"),
  look_at_video: adds("Look at a video"),
  separate_video: adds("Take a video apart"),
  wait_for_choice: adds("Wait for the person's choice"),
  wait_for_notes: adds("Wait for the person's notes"),

  extract_reference: replaces("Read a web page"),
  ask_basics: replaces("Ask the person the basics"),
  choose_basics: replaces("Record the basics"),
  propose_angles: replaces("Propose what the film says"),
  choose_angle: replaces("Record what the film says"),
  write_brief: replaces("Write the brief"),
  show_material: replaces("Show the material"),
  choose_material: replaces("Record the material"),
  propose_story: replaces("Propose the story"),
  choose_story: replaces("Record the story"),
  add_transcript: replaces("Lay out the captions"),
  choose_transcript: replaces("Record the captions"),
  propose_sketches: replaces("Make the sketches"),
  choose_sketches: replaces("Record the sketches"),
  propose_motion: replaces("Propose how each beat moves"),
  choose: replaces("Record how each beat moves"),
  propose_ending: replaces("Propose the endings"),
  choose_ending: replaces("Record the ending"),
  redo_beat: replaces("Make a beat again"),
  choose_redo: replaces("Record the beat made again"),
  choose_publish: replaces("Record where it is published"),
  write_film: replaces("Write the film as scenes"),
  write_film_code: replaces("Write the film"),
  render_stills: replaces("Render the draft"),
  render_video: replaces("Render the final video"),
};
