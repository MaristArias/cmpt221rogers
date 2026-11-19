# Lab 10 Decision Log

## Predictions before coding

A first GET of the draft should come back 200 with an empty list and no cookie, because nothing was saved yet.

A valid answer should come back 201 with a Location header and should be the first thing that sets the checkin.sid cookie.

A bad value like 45 minutes or the string "false" should come back 400 and should not make a cookie.

A question that does not exist should come back 404, which is different from bad input.

Answering the same question twice should come back 409 and keep the first answer.

## Resource model

The draft is one object per browser session. It only holds the answer values, keyed by question id, for example workspace set to quiet and the visit length set to 60.

The prompts are not stored. They come from the question list every time, so if a prompt changes the draft shows the new one.

Readiness is not stored either. It is worked out from the saved answers each time someone asks for it.

## Request flow

request
→ express.json() reads the body
→ a header on every /api response so nothing gets cached
→ the session middleware
→ the route checks the basic shape with readAnswerBody()
→ the draft service loads the questions, finds the question and checks the value type
→ only then the route saves the answer in req.session
→ response
↘ any error goes to errorHandler(), which sends a safe JSON error

## Where each part lives

**app.js** builds the app and puts the middleware in order. It never calls listen(). server.js is still the only file that starts the server.

**answerInput.js** checks the input. It trims and lowercases the question id and string answers. It never turns "30" into 30 or "false" into false.

**draftService.js** holds the draft logic. It only works with plain values, so it never sees req, res or the session. The readiness change reused this same service instead of building a new answer in the route.

**draftRoutes.js** is the HTTP part. It calls the service and only writes to the session after the service accepts the change.

**errors.js** has the error types and the final error handler. It also adds the no cache header to errors, because a bad JSON body fails before the header middleware runs.

## Important decisions

**No cookie on a read.** The session is set to saveUninitialized false, and reads never write to req.session. So a GET of the draft or readiness never makes a cookie.

**Check before saving.** Every check happens before req.session is touched. That is why a 400, 404 or 409 never creates or changes a draft.

**Clearing the draft.** If the browser sent a session cookie, the route destroys the session on the server and clears the cookie with the same path and flags it was created with. If there was no session it still returns 204.

**Strict types.** The answer has to already be the right type. The visit length options are numbers, and includes() uses strict matching, so 30 works but "30" does not.

## What is in the cookie and what is in the session store

The cookie only holds a signed random session id. It does not hold any answers.

The session store on the server holds the answers for that id. It is in memory, so a server restart wipes every draft.

Neither one proves who a person is. The id is just a random key for one browser. Anyone with that cookie would see the same draft, and a different browser gets a different empty draft. This is not a login and not real saving like a database.

## My three tests

**Typed value boundary.** The string "false" is rejected with 400 and no cookie, then the Boolean false is saved with 201. This protects against a check like if (!value) that would throw away a real false answer.

**Two client isolation.** Two clients on the same app save different answers, read both drafts, then the first one clears its draft. The second draft is exactly the same as before. This protects against drafts being shared between browsers.

**Recovery.** The first question load fails and returns 503 with no cookie and no leaked details. The second request on the same app works and saves the answer. This protects against one failure breaking the app.

## Test results

npm test passed 15 out of 15, which covers the contract tests, the change tests and my three tests.

I also checked by hand that every wrong method gives 405 with the right Allow header, that deleting an answer this browser never saved gives 404, that clearing with no session still gives 204, and that an unexpected error gives a safe 500.

## AI assistance

I had a slight issue in this block regarding async add, and ask Claude for assistance and thats it.
// Returns the new answers object and the created answer. Throws on any rejection.
async add(answers = {}, { questionId, value }) {
const list = await questions();
const question = list.find((item) => item.id === questionId);

      if (!question) throw questionNotFound();

      const cleanValue = readAnswerValue(question, value);
      if (Object.hasOwn(answers, questionId)) throw answerExists();

      return {
        answers: { ...answers, [questionId]: cleanValue },
        answer: toAnswer(question, cleanValue),
      };
    },
