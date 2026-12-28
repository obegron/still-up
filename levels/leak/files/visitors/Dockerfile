FROM alpine:3.22
RUN apk add --no-cache python3 py3-psycopg py3-psycopg-c
COPY visitors.py /
CMD ["python3", "-u", "/visitors.py"]
