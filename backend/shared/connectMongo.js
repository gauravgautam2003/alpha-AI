const RETRY_DELAY_MS = 5_000;
const SERVER_SELECTION_TIMEOUT_MS = 8_000;

const wait = (duration) => new Promise((resolve) => setTimeout(resolve, duration));

export async function connectMongo(mongoose, serviceName) {
    const uri = process.env.MONGODB_URI?.trim();
    if (!uri) {
        throw new Error("MONGODB_URI environment variable is required");
    }

    while (mongoose.connection.readyState !== 1) {
        try {
            await mongoose.connect(uri, {
                serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
            });
            console.log(`${serviceName}: database connected successfully`);
            return;
        } catch (error) {
            console.error(`${serviceName}: database unavailable; retrying: ${error.message}`);
            await wait(RETRY_DELAY_MS);
        }
    }
}
