# vnxytech bot (Netlify + MetaApi)

Every minute, the bot evaluates the M1 XAU/USD signal and trades on your **demo** MT5 account through MetaApi. Its positions appear in the MT5 app on your phone. You control the bot from the **Bot** tab in the vnxytech app.

## Setup

1. **MetaApi**: sign up at metaapi.cloud. Then go to *Accounts → Add account*, enter your MT5 **demo** login, password and server, and wait until it shows *Deployed / Connected*.
   - Copy the **Account ID**.
   - Go to *API tokens* and create a token.
2. **Netlify**: *Add new project → Import from GitHub →* `vnxytech-tradeviuw`, and set **Base directory = `bot`**.
3. In Netlify, open *Project configuration → Environment variables* and add:
   - `METAAPI_TOKEN`: the MetaApi token
   - `METAAPI_ACCOUNT_ID`: the MT5 account ID in MetaApi
   - `METAAPI_REGION`: `new-york` (or `london` / `singapore`, matching the account's region)
   - `BOT_KEY`: a long password you make up yourself (the app uses it)
4. Redeploy. Then open the **Bot** tab in the app and enter the Netlify address and the `BOT_KEY`.

## Safety

- Live accounts are locked. The bot turns itself off when the account is not a demo account.
- There is a daily loss limit (equity measured against the day's starting balance) and a maximum number of trades per day.
- The **STOP DARURAT** button closes every bot position (those with clientId `VNXY…`) and turns the bot off.
- Every order carries an SL and a TP at the broker, so they stay protected even if the server goes down.
