/**
 * @author lsy
 * NovelSpider的程序入口
 */
const spider = require('./novel-spider');
const targetName = 'qidian';

(async () => {
	try {
		await spider.createSpiderServer(targetName);
	} catch (err) {
		console.error('Error running spider:', err.message || err.stack);
		process.exit(1);
	}
})();

