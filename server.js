const express = require('express');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const TelegramBot = require('node-telegram-bot-api');

const app = express();
const port = 3000;
const token = '8518537608:AAHmlo9QGGFhT0QZEuPNn3VjASTH6X8QqzI';
const bot = new TelegramBot(token, { polling: true });

app.set('view engine', 'ejs');
app.use(express.static('public'));

// إنشاء المجلدات
if (!fs.existsSync('./videos')) fs.mkdirSync('./videos');
if (!fs.existsSync('./thumbnails')) fs.mkdirSync('./thumbnails');
if (!fs.existsSync('./temp')) fs.mkdirSync('./temp');

// ========== الأقسام المطلوبة ==========
const categories = [
    { id: 'all', name: 'الكل', icon: 'fa-solid fa-grid-2' },
    { id: 'har', name: 'سالب حار', icon: 'fa-solid fa-fire' },
    { id: 'farakh', name: 'فرخ عراقي', icon: 'fa-solid fa-iraq' },
    { id: 'kahbeh', name: 'كحبه عربيه', icon: 'fa-solid fa-arab' }
];

// ========== استقبال فيديوهات ==========
bot.on('video', (msg) => {
    const video = msg.video;
    const chatId = msg.chat.id;
    const caption = msg.caption || '';
    
    console.log('📥 استقبال فيديو جديد...');
    
    // تحديد التصنيف من التعليق
    let category = 'all';
    let title = caption;
    
    if (caption.includes('#حار')) category = 'har';
    else if (caption.includes('#عراقي')) category = 'farakh';
    else if (caption.includes('#عربية')) category = 'kahbeh';
    
    // إزالة الهاشتاج من العنوان
    title = title.replace(/#\w+\s*/g, '').trim();
    if (!title) title = 'فيديو جديد';
    
    bot.downloadFile(video.file_id, './temp/').then((filePath) => {
        const date = new Date();
        const dateStr = `${date.getFullYear()}-${date.getMonth()+1}-${date.getDate()}`;
        const videoName = `${dateStr}_${category}_${title}.mp4`;
        const videoPath = `./videos/${videoName}`;
        
        fs.renameSync(filePath, videoPath);
        console.log(`✅ فيديو: ${title} (${category})`);
        
        // استخراج صورة مصغرة
        const thumbnailName = `${videoName}.jpg`;
        const thumbnailPath = `./thumbnails/${thumbnailName}`;
        exec(`ffmpeg -i "${videoPath}" -ss 00:00:01 -frames:v 1 "${thumbnailPath}" -y`, () => {});
        
        bot.sendMessage(chatId, 
            `✅ تم رفع الفيديو\n` +
            `📹 ${title}\n` +
            `📂 ${categories.find(c => c.id === category).name}`
        );
        
    }).catch(() => {
        bot.sendMessage(chatId, '❌ فشل رفع الفيديو');
    });
});

// ========== رسالة الترحيب ==========
bot.on('message', (msg) => {
    if (msg.video) return;
    bot.sendMessage(msg.chat.id, 
        '🎬 أرسل فيديو مع:\n' +
        '#حار  لفيديو سالب حار\n' +
        '#عراقي لفرخ عراقي\n' +
        '#عربية لكحبه عربيه'
    );
});

// ========== قراءة الفيديوهات ==========
function getVideos(category = 'all') {
    try {
        const files = fs.readdirSync('./videos');
        
        let videos = files.map(file => {
            const stats = fs.statSync(`./videos/${file}`);
            
            // استخراج التصنيف
            let fileCategory = 'all';
            if (file.includes('_har_')) fileCategory = 'har';
            else if (file.includes('_farakh_')) fileCategory = 'farakh';
            else if (file.includes('_kahbeh_')) fileCategory = 'kahbeh';
            
            // استخراج العنوان
            let title = file.replace('.mp4', '').replace(/^\d+-\d+-\d+_/, '').replace(/^(\w+)_/, '');
            
            const thumbnailName = `${file}.jpg`;
            const thumbnailPath = `./thumbnails/${thumbnailName}`;
            const hasThumbnail = fs.existsSync(thumbnailPath);
            
            return {
                name: file,
                title: title,
                category: fileCategory,
                categoryName: categories.find(c => c.id === fileCategory)?.name || 'الكل',
                url: '/videos/' + file,
                thumbnail: hasThumbnail ? '/thumbnails/' + thumbnailName : null,
                size: (stats.size / (1024 * 1024)).toFixed(1) + ' MB',
                date: stats.mtime
            };
        });
        
        videos.sort((a, b) => b.date - a.date);
        
        if (category !== 'all') {
            videos = videos.filter(v => v.category === category);
        }
        
        return videos;
            
    } catch (err) {
        return [];
    }
}

// ========== الصفحات ==========
app.get('/', (req, res) => {
    const category = req.query.cat || 'all';
    const videos = getVideos(category);
    res.render('index', { 
        videos, 
        categories,
        currentCategory: category
    });
});

app.get('/watch/:name', (req, res) => {
    const videos = getVideos();
    const video = videos.find(v => v.name === req.params.name);
    if (video) {
        res.render('watch', { video });
    } else {
        res.redirect('/');
    }
});

app.use('/videos', express.static('videos'));
app.use('/thumbnails', express.static('thumbnails'));

app.listen(port, '0.0.0.0', () => {
    console.log('\n✨ الموقع شغال ✨');
    console.log(`http://localhost:${port}`);
});
