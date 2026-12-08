FROM clamav/clamav:stable

RUN apk add --no-cache python3 \
    && sed -i '/^#*HeuristicAlerts /d;/^#*AlertEncrypted /d;/^#*AlertExceedsMax /d;/^#*MaxThreads /d' /etc/clamav/clamd.conf \
    && printf '\nHeuristicAlerts yes\nAlertEncrypted yes\nAlertExceedsMax yes\nMaxThreads 5\n' >> /etc/clamav/clamd.conf

COPY student-document-scanner.py /opt/kouponly/scanner.py
COPY start-student-document-scanner.sh /opt/kouponly/start.sh
ENV KOUPONLY_CLAMD_SOCKET=/tmp/clamd.sock KOUPONLY_DOCUMENT_SCAN_HOST=0.0.0.0 CLAMAV_NO_MILTERD=true
ENTRYPOINT ["/bin/sh", "/opt/kouponly/start.sh"]
