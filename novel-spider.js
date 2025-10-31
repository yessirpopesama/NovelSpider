/**
 * NovelSpider的爬虫模块
 */
const fs = require('fs').promises;
const http = require('http');
const https = require('https');
const { URL } = require('url');
const config = require('./config');
const strategy = require('./spider-strategy');
const iconv = require('iconv-lite');

/**
 * @private 
 * 写入我们所需要的文件
 */
async function writeIntoFile(data) {
  try {
    await fs.writeFile('output.txt', data, 'utf-8');
    console.log('File write done!');
  } catch (err) {
    console.error('Error writing file:', err.stack);
    throw err;
  }
}

/**
 * @private 
 * 获取页面的正文内容
 */
async function getWebsiteContent(buffer, objName) {
  // 处理特殊编码
  const encoding = objName === 'shubao' ? 'GBK' : 'utf-8';
  const contentStr = iconv.decode(buffer, encoding);
  
  try {
    // 使用 Promise 方式获取策略结果
    const content = await strategy.findStrategy(contentStr, objName);
    
    // 获取目标爬虫结果
    if (content) {
      // 写入文件
      await writeIntoFile(content);
    } else {
      console.log('Content spider failed!!!');
    }
  } catch (err) {
    console.error('Error processing content:', err.stack);
  }
}

/**
 * 使用 http/https 模块获取网页内容（兼容性更好，支持重定向）
 */
function fetchWebsite(url, maxRedirects = 5, redirectCount = 0) {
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
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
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
          return fetchWebsite(redirectUrl, maxRedirects, redirectCount + 1)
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

exports.createSpiderServer = async function(targetName) {
  // 根据target点查看是否存在爬虫策略
  const targetConfig = config.find(object => object.targetName === targetName);
  
  if (!targetConfig) {
    console.log('Spider Strategy Not Found!!!! owo');
    return;
  }
  
  try {
    console.log('Spider Strategy ready');
    console.log(`Fetching URL: ${targetConfig.url}`);
    // 使用 http/https 模块获取页面数据
    const buffer = await fetchWebsite(targetConfig.url);
    console.log(`Fetched ${buffer.length} bytes`);
    await getWebsiteContent(buffer, targetConfig.targetName);
  } catch (err) {
    console.error('Error in createSpiderServer:', err.message || err.stack);
    throw err;
  }
};

