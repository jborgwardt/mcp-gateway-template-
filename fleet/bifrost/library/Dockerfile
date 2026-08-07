FROM python:3.12-alpine
WORKDIR /app
COPY build_library.py /app/build_library.py
COPY entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh
EXPOSE 8000
ENTRYPOINT ["/app/entrypoint.sh"]
