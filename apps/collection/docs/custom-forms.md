# Custom forms

Open **Custom forms** from Collection home. Forms published by the team's scouting lead
appear for eligible scouters. Team forms use the event roster; team-match and
alliance-match forms use the cached match schedule. Assignments are suggestions,
not restrictions on the scout's choice of target.

Collection automatically downloads the available definitions while connected.
After the scout selects Submit, the captured revision and answers are persisted
before upload. The same response UUID is retried on reconnect or manual refresh.
A server acknowledgement removes the pending record. An edited definition does
not reinterpret earlier answers; the API checks the captured revision. Closing
intake, deleting a form, or removing a scouter's eligibility prevents further
submissions (pending responses remain on the original device). There is no
cross-team sharing or QR export for these forms.

Photo answers use compressed JPEGs embedded in the existing versioned response
format; photos over 100 KB must be cropped further. The existing Dashboard
resource limit of 512 KiB per form (and 1,000 responses) still applies, so photo
heavy forms need dedicated attachment storage before broad production use.
A native app rebuild is required for the image picker.
