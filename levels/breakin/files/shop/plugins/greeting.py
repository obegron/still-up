# Says hello on /hello, for the opening of the second shop
def handle(path, headers, query):
    if path == "/hello": return "Welcome to our second shop!"
