const express = require('express');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const multer = require('multer');

const app = express();
app.use(express.json());

const ARTIFACTS_DIR = path.join(__dirname, 'artifacts');
if (!fs.existsSync(ARTIFACTS_DIR)) fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });

let trainingProcess = null;
let logFile = path.join(ARTIFACTS_DIR, 'train.log');

app.post('/train', (req, res) => {
	if (trainingProcess) return res.status(400).json({ error: 'training_already_running' });

	// optional params
	const epochs = req.body?.epochs || 1;
	const batch = req.body?.batch || 8;

	const py = process.platform === 'win32' ? 'python' : 'python3';
	const script = path.join(__dirname, 'train.py');

	const args = [script, '--data', path.join(__dirname, '..', 'dataset'), '--out', ARTIFACTS_DIR, '--epochs', String(epochs), '--batch', String(batch)];

	const outStream = fs.createWriteStream(logFile, { flags: 'a' });

	trainingProcess = spawn(py, args, { cwd: __dirname, env: process.env });

	trainingProcess.stdout.on('data', (data) => {
		outStream.write(data);
	});
	trainingProcess.stderr.on('data', (data) => {
		outStream.write(data);
	});
	trainingProcess.on('close', (code) => {
		outStream.write(`process_exit:${code}\n`);
		trainingProcess = null;
	});

	res.json({ status: 'started' });
});

app.get('/status', (req, res) => {
	res.json({ running: !!trainingProcess });
});

app.get('/logs', (req, res) => {
	if (!fs.existsSync(logFile)) return res.status(404).send('no logs');
	res.sendFile(logFile);
});

// return latest model info
app.get('/model/latest', (req, res) => {
	try {
		const files = fs.readdirSync(ARTIFACTS_DIR).filter(f => f.endsWith('.pth'));
		if (!files.length) return res.status(404).json({ error: 'no_model' });
		files.sort((a,b)=> fs.statSync(path.join(ARTIFACTS_DIR,b)).mtimeMs - fs.statSync(path.join(ARTIFACTS_DIR,a)).mtimeMs);
		const latest = files[0];
		const stat = fs.statSync(path.join(ARTIFACTS_DIR, latest));
		res.json({ file: latest, mtime: stat.mtimeMs, path: `/artifacts/${latest}` });
	} catch (e) {
		res.status(500).json({ error: 'failed', details: String(e) });
	}
});

// file upload handling for prediction
const upload = multer({ dest: path.join(__dirname, 'tmp') });
if (!fs.existsSync(path.join(__dirname, 'tmp'))) fs.mkdirSync(path.join(__dirname, 'tmp'), { recursive: true });

app.post('/predict', upload.single('image'), (req, res) => {
	if (!req.file) return res.status(400).json({ error: 'no_file' });

	const py = process.platform === 'win32' ? 'python' : 'python3';
	const script = path.join(__dirname, 'predict.py');
	// try to use latest checkpoint
	let modelPath = null;
	try {
		const files = fs.readdirSync(ARTIFACTS_DIR).filter(f => f.endsWith('.pth'));
		if (files.length) {
			// pick the most recent by mtime
			files.sort((a,b)=> fs.statSync(path.join(ARTIFACTS_DIR,b)).mtimeMs - fs.statSync(path.join(ARTIFACTS_DIR,a)).mtimeMs);
			modelPath = path.join(ARTIFACTS_DIR, files[0]);
		}
	} catch (e) {
		// ignore
	}

	if (!modelPath) {
		// cleanup temp file and return clear error
		try { fs.unlinkSync(req.file.path); } catch (e) {}
		return res.status(404).json({ error: 'no_model' });
	}

	const args = [script, '--image', req.file.path, '--model', modelPath];
	const proc = spawn(py, args, { cwd: __dirname, env: process.env });
	let out = '';
	let err = '';
	proc.stdout.on('data', data => { out += data.toString(); });
	proc.stderr.on('data', data => { err += data.toString(); });
	proc.on('close', code => {
		// remove temp file
		try { fs.unlinkSync(req.file.path); } catch (e) {}
		if (code !== 0) {
			return res.status(500).json({ error: 'prediction_failed', details: err });
		}
		try {
			const parsed = JSON.parse(out);
			res.json(parsed);
		} catch (e) {
			res.status(500).json({ error: 'invalid_output', raw: out, details: err });
		}
	});
});

app.use('/artifacts', express.static(ARTIFACTS_DIR));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`backend listening on ${PORT}`));

