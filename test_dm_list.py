#!/usr/bin/env python3
"""
Test DM list endpoint specifically
"""

import requests
import json
import time

BASE_URL = "https://grudge-deploy-fix.preview.emergentagent.com/api"

# Register a test user
timestamp = str(int(time.time()))
response = requests.post(f"{BASE_URL}/auth/register", json={
    "email": f"dmlist.test.{timestamp}@test.com",
    "password": "password123",
    "name": "DM List Test User"
})

if response.status_code == 200:
    user_data = response.json()
    token = user_data.get("session_token")
    user_id = user_data.get("user_id")
    
    print(f"User registered: {user_id}")
    
    # Test DM list endpoint
    headers = {"Authorization": f"Bearer {token}"}
    
    # Try DM list
    list_response = requests.get(f"{BASE_URL}/chats/dm/list", headers=headers)
    print(f"DM list response: {list_response.status_code} - {list_response.text}")
    
else:
    print(f"Registration failed: {response.status_code} - {response.text}")