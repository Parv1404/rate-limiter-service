import "dotenv/config";
import createApp from "./app.js";
import connectDb from "./src/config/db.js";
const app = createApp();
// connecting DB and starting the server
connectDb().then(() => {
    app.listen(process.env.PORT, () => {
        console.log(`Server listening at PORT: ${process.env.PORT}`);
    });
}, () => {
    console.log("Database connection failed. Server not started.");
});
// We followed this structure as later we can: test the app without starting a server, reuse the Express app, keep responsibilities separate otherwise we will be mixing app creation and starting the server.
