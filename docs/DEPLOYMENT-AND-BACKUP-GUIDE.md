# Project Deployment & Backup Guide: BigRock NVMe VPS

This guide provides a step-by-step process for deploying your Next.js application to a new BigRock NVMe VPS and configuring daily automated backups.

---

## Part 1: Initial VPS Setup

Before deploying, ensure your VPS is ready. 

1. **Access your server via SSH:**
   ```bash
   ssh root@your-server-ip
   ```

2. **Update system and install dependencies:**
   ```bash
   apt update && apt upgrade -y
   apt install -y nodejs npm git nginx certbot python3-certbot-nginx
   ```

3. **Install Node.js via NVM (Recommended for better version management):**
   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
   source ~/.bashrc
   nvm install 20
   ```

4. **Set up a non-root user (Security Best Practice):**
   ```bash
   adduser deploy
   usermod -aG sudo deploy
   ```

---

## Part 2: Deploying Your Project

We will use **PM2** to keep your application running permanently.

1. **Clone your repository (as `deploy` user):**
   ```bash
   su - deploy
   git clone <your-repo-url>
   cd omnibrand
   npm install
   npm run build
   ```

2. **Install PM2 globally:**
   ```bash
   npm install -g pm2
   ```

3. **Start your application with PM2:**
   ```bash
   pm2 start npm --name "omnibrand" -- run start
   pm2 save
   pm2 startup
   ```

4. **Configure Nginx as a Reverse Proxy:**
   Create a config file: `/etc/nginx/sites-available/omnibrand`
   ```nginx
   server {
       listen 80;
       server_name yourdomain.com;
       location / {
           proxy_pass http://localhost:3000;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection 'upgrade';
           proxy_set_header Host $host;
           proxy_cache_bypass $http_upgrade;
       }
   }
   ```
   Enable it: `ln -s /etc/nginx/sites-available/omnibrand /etc/nginx/sites-enabled/` and restart Nginx: `systemctl restart nginx`.

5. **Enable HTTPS (SSL):**
   ```bash
   certbot --nginx -d yourdomain.com
   ```

---

## Part 3: Daily Automated Backups

For a robust backup strategy, we will backup the **PostgreSQL Database** and your **Media Assets** (S3/storage).

1. **Create a backup script (`/home/deploy/backup.sh`):**
   ```bash
   #!/bin/bash
   TIMESTAMP=$(date +"%Y-%m-%d")
   BACKUP_DIR="/home/deploy/backups"
   mkdir -p $BACKUP_DIR

   # Backup Database
   pg_dump -h db.supabase.co -U postgres omnibrand_db > $BACKUP_DIR/db_$TIMESTAMP.sql

   # Compress and remove older than 7 days
   tar -czf $BACKUP_DIR/full_backup_$TIMESTAMP.tar.gz $BACKUP_DIR/db_$TIMESTAMP.sql
   find $BACKUP_DIR -type f -mtime +7 -name "*.tar.gz" -delete
   ```

2. **Make it executable:**
   ```bash
   chmod +x /home/deploy/backup.sh
   ```

3. **Schedule with Cron (Run daily at 2 AM):**
   ```bash
   crontab -e
   ```
   Add this line:
   ```bash
   0 2 * * * /home/deploy/backup.sh
   ```

4. **(Pro Tip) Off-site backups:** Use `rclone` to automatically sync the `/home/deploy/backups` folder to Google Drive, Dropbox, or an S3 bucket.

---

## Next Steps

1. **Database Connection:** Update your `.env` on the server to point to your production database credentials.
2. **Security:** Disable password login for SSH and use SSH Keys (`ssh-copy-id`).
3. **Monitoring:** Since you have a production server, keep an eye on your disk usage (`df -h`) and PM2 logs (`pm2 logs`).
