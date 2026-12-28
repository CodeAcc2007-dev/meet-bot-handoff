import { createMeetBotServer } from "../src/server.ts";
import { cloud } from "../src/cloud.ts";
if (!cloud || !process.env.MEET_BOT_PUBLIC_ORIGIN || !process.env.MEET_BOT_USERNAME ||
    !process.env.MEET_BOT_PASSWORD || !process.env.BLOB_READ_WRITE_TOKEN) throw Error("Missing hosted workspace settings.");
export default createMeetBotServer();
