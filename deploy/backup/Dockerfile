FROM postgres:16-alpine

RUN apk add --no-cache openssl rclone

COPY backup.sh restore.sh /usr/local/bin/
RUN chmod 755 /usr/local/bin/backup.sh /usr/local/bin/restore.sh

ENTRYPOINT ["/usr/local/bin/backup.sh"]
CMD ["nightly"]
