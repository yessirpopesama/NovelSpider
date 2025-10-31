/**
 * 爬虫抓取的策略文件， 根据不同网站类型进行解析
 */
const http = require('http');
const https = require('https');
const { URL } = require('url');
const cheerio = require('cheerio');
const iconv = require('iconv-lite');

/**
 * 书宝的抓取策略
 */
function method_shubao(content) {
	const $ = cheerio.load(content);
	return $('#view_content_txt').text().trim();
}

/**
 * 起点的抓取策略有些不同，需要解析web源代码中包含txt文件的url，再通过http/https访问获取里面的内容
 */
function method_qidian(content) {
	const re = /(http[s]?:\/\/.*?\.(txt))/gi;
	const matches = content.match(re);
	return matches ? matches[0] : null;
}

/**
 * 使用 http/https 模块获取文本文件内容（兼容性更好，支持重定向）
 */
function fetchTextFile(url, maxRedirects = 5, redirectCount = 0) {
	return new Promise((resolve, reject) => {
		try {
			const urlObj = new URL(url);
			const isHttps = urlObj.protocol === 'https:';
			const client = isHttps ? https : http;
			
			const options = {
				hostname: urlObj.hostname,
				port: urlObj.port || (isHttps ? 443 : 80),
				path: urlObj.pathname + urlObj.search,
				method: 'GET',
				headers: {
					'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
					'Accept': 'text/plain,*/*;q=0.8'
				}
			};
			
			const req = client.request(options, (res) => {
				// 处理重定向 (301, 302, 303, 307, 308)
				if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
					if (redirectCount >= maxRedirects) {
						reject(new Error(`Too many redirects (max: ${maxRedirects})`));
						return;
					}
					
					// 处理相对路径和绝对路径
					let redirectUrl = res.headers.location;
					if (!redirectUrl.startsWith('http://') && !redirectUrl.startsWith('https://')) {
						// 相对路径，需要拼接基础 URL
						if (redirectUrl.startsWith('/')) {
							redirectUrl = `${urlObj.protocol}//${urlObj.hostname}${redirectUrl}`;
						} else {
							redirectUrl = `${urlObj.protocol}//${urlObj.hostname}${urlObj.pathname.replace(/\/[^/]*$/, '/')}${redirectUrl}`;
						}
					}
					
					console.log(`Redirecting (${res.statusCode}) to: ${redirectUrl}`);
					// 递归处理重定向
					return fetchTextFile(redirectUrl, maxRedirects, redirectCount + 1)
						.then(resolve)
						.catch(reject);
				}
				
				if (res.statusCode < 200 || res.statusCode >= 300) {
					reject(new Error(`HTTP error! status: ${res.statusCode}`));
					return;
				}
				
				const chunks = [];
				res.on('data', (chunk) => {
					chunks.push(chunk);
				});
				
				res.on('end', () => {
					const buffer = Buffer.concat(chunks);
					resolve(buffer);
				});
			});
			
			req.on('error', (err) => {
				reject(err);
			});
			
			req.end();
		} catch (err) {
			reject(err);
		}
	});
}

/**
 * 查找并执行爬虫策略
 * @param {string} content - 网页内容
 * @param {string} targetName - 目标网站名称
 * @returns {Promise<string>} 爬取的内容
 */
exports.findStrategy = async function(content, targetName) {
	if (targetName === 'shubao') {
		return method_shubao(content);
	}
	
	if (targetName === 'qidian') {
		const targetUrl = method_qidian(content);
		if (!targetUrl) {
			throw new Error('Failed to extract txt URL from qidian content');
		}
		
		console.log(`Fetching txt file from: ${targetUrl}`);
		const buffer = await fetchTextFile(targetUrl);
		console.log(`Fetched ${buffer.length} bytes from txt file`);
		return iconv.decode(buffer, 'gb2312');
	}
	
	throw new Error(`Unknown target name: ${targetName}`);
};

