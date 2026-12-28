FROM alpine:3.22
RUN apk add --no-cache python3 py3-psycopg py3-psycopg-c
COPY app.py /
CMD ["python3", "-u", "/app.py"]
