#!/usr/bin/env python3

import asyncio
import httpx
import json

async def test_unread_chat_endpoints():
    """Test the new unread chat tracking endpoints"""
    
    base_url = "http://localhost:8001/api"
    
    # Test 1: Try to access unread counts without authentication (should fail)
    print("Test 1: Accessing unread counts without auth...")
    async with httpx.AsyncClient() as client:
        response = await client.get(f"{base_url}/chats/unread-counts")
        print(f"Status: {response.status_code}")
        print(f"Response: {response.json()}")
        assert response.status_code == 401
        print("✓ Correctly returns 401 for unauthenticated request\n")
    
    # Test 2: Try to mark chat as read without authentication (should fail)
    print("Test 2: Marking chat as read without auth...")
    async with httpx.AsyncClient() as client:
        response = await client.post(f"{base_url}/chats/team/test_team/mark-read")
        print(f"Status: {response.status_code}")
        print(f"Response: {response.json()}")
        assert response.status_code == 401
        print("✓ Correctly returns 401 for unauthenticated request\n")
    
    print("All tests passed! The endpoints are properly protected and responding correctly.")

if __name__ == "__main__":
    asyncio.run(test_unread_chat_endpoints())