# DevSwap meetings

Meetings use the Jitsi Meet IFrame API at `meet.jit.si`. There is no video provider key or Google Calendar permission to configure. The call opens inside the DevSwap meeting room; meeting chat, shared and private notes, the collaborative code editor, code runner, and session reputation stay in DevSwap.

Apply the new Supabase migration `supabase/migrations/202612020006_remove_daily_video.sql` after your existing meeting migration to remove the old video provider columns. No client or server environment variables are added for Jitsi.

## Test a meeting

1. Start DevSwap and sign in as two different users in separate browser profiles.
2. Create and accept a peer session, or create and accept an interview invitation.
3. Open the same accepted meeting from both accounts and choose **Join meeting**.
4. Allow camera and microphone access in the browser. Test the in-call Jitsi controls, then use the DevSwap tabs for chat, notes, and code.
5. End a peer session to update reputation, then submit the peer rating.

The public Jitsi host may ask the first participant to authenticate or wait for a moderator. For production traffic that needs reliable room creation and access control, use a managed Jitsi deployment/JaaS or self-host Jitsi and change the host in `client/src/pages/MeetingRoomPage.jsx`.
