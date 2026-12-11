import "dotenv/config";
import express from "express";
import cors from "cors";

import authRouter from "./routes/authRouter.js";
import officerRouter from "./routes/officerRouter.js";
import submissionRouter from "./routes/submissionRouter.js";
import adminRouter from "./routes/adminRouter.js";
import reportRouter from "./routes/reportRouter.js";

const app = express();

app.set('trust proxy', 1);

const allowedOrigins = (process.env.FRONTEND_ORIGIN || "http://localhost:5173")
	.split(',')
	.map((origin) => origin.trim())
	.filter(Boolean);

app.use(cors({
	origin(origin, callback) {
		return callback(null, !origin || allowedOrigins.includes(origin));
	},
	credentials: true,
}));
app.use((req, res, next) => {
	const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
	const origin = req.get('Origin');
	if (isMutation && origin && !allowedOrigins.includes(origin)) {
		return res.status(403).json({ error: 'Request origin is not allowed' });
	}
	return next();
});
app.use(express.json());

app.use("/auth", authRouter);
app.use("/officers", officerRouter);
app.use("/submissions", submissionRouter); 
app.use("/admin", adminRouter);
app.use("/reports", reportRouter);

app.get("/health", (req,res) => res.json({ ok:true }));

app.use((error, _req, res, _next) => {
	if (error?.name === 'MulterError') {
		const message = error.code === 'LIMIT_FILE_SIZE'
			? 'Each document must be 5 MB or smaller.'
			: error.code === 'LIMIT_FILE_COUNT'
				? 'You can upload no more than 10 documents.'
				: 'The document upload could not be accepted.';
		return res.status(400).json({ error: message });
	}
	if (error?.message?.startsWith('Unsupported document type.')) {
		return res.status(400).json({ error: error.message });
	}
	console.error('Unhandled API error:', error);
	return res.status(500).json({ error: 'An unexpected server error occurred.' });
});

const port = process.env.PORT || 4000;

export const server = app.listen(port, () => console.log(`Backend Listening on port: ${port}`));