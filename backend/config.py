import os
from pymongo import MongoClient
from gridfs import GridFS

client = MongoClient(os.getenv("MONGODB_URI", "mongodb://127.0.0.1:27017"),
                     serverSelectionTimeoutMS=3000)
db = client[os.getenv("MONGODB_DATABASE", "hypecut")]
fs = GridFS(db)
