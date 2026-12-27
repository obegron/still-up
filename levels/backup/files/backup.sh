#!/bin/sh
# Backup of the database. cron runs this in the machine, every night at 02:00. /Jonas
cd "$(dirname "$0")"
file=backups/shop-$(date -u +%F).sql.gz

docker exec db pg_dump -U backup shop 2>/dev/null | gzip > $file
if [ $? = 0 ]
then echo "$(date -u +%F) backup OK" >> backup.log
else echo "$(date -u +%F) backup FAILED" >> backup.log
fi

# Keep the last 8
ls backups/shop-*.sql.gz | sort -r | tail -n +9 | xargs rm -f
