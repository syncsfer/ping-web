# SendBloc

Send and receive end-to-end encrypted [SendBloc](https://www.sendbloc.com) messages from your own programs.

Your program gets its own wallet and chats like any other user. Messages are encrypted and opened where it runs, by the same code as the app, and travel over independent relays. There is no API key and no central API.

This is beta software. It hasn't had an independent security audit, and names may still change.

## Start

You need Node.js 22 or later.

```sh
npm install sendbloc
npx sendbloc new     # prints 12 words for a new wallet
```

Keep the 12 words in an environment variable, not in your code. Then save this as `bot.mjs`:

```js
import { SendBloc } from 'sendbloc';

const me = await SendBloc.open({ words: process.env.SENDBLOC_WORDS, username: 'helper', accept: true });
console.log('Write to me:', me.code);

me.on('message', async m => {
  if (m.text === 'ping') await m.reply('pong');
});
```

Run `node bot.mjs`, open [SendBloc](https://www.sendbloc.com/app/), start a conversation with the code it prints, and send "ping".

History is kept, encrypted, in `./sendbloc-data`. Keep that folder between restarts and out of version control.

## Other languages

`npx sendbloc` runs a small server that offers the same over HTTP, for use on the same computer. It needs `SENDBLOC_WORDS` and `SENDBLOC_TOKEN` in the environment.

## Guide

Everything it can do, with an example in Python: https://www.sendbloc.com/developers.html

## Good to know

- Tell people they're writing to a program. Whoever runs it can read what they send.
- Don't send messages people didn't ask for, and don't send in bulk.
- Anyone who has the 12 words can read your program's messages and write in its name.

## License

[MIT](LICENSE). The licenses of the software it includes are at the end of `sendbloc.mjs`.
