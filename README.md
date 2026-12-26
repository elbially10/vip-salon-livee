# مركز تجميل VIP للرجال

موقع وأبلكيشن وسيرفر: حجز، دور، كارت VIP باسم الزبون، نقط، معرض قصات، ولوحة تحكم على `/admin`.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/elbially10/vip-salon)

- **Cloudflare:** دوس الزرار، واكتب `ADMIN_PASSWORD` (٨ حروف أو أكتر). قاعدة البيانات والجداول بيتعملوا لوحدهم.
- **أي سيرفر Node 22.13 أو أحدث:** `ADMIN_PASSWORD=... DB_FILE=/data/vip.db node node-server.js`. لو ورا بروكسي ضيف `TRUST_PROXY=1`، ولازم المساحة تكون دايمة عشان البيانات ماتضيعش.
- **الاختبارات:** `npm test`

الأسعار الافتراضية تجريبية، وبتتغير من لوحة التحكم.

Designed By Mahmoud Elbialy, 01063468432
