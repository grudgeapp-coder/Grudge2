#!/usr/bin/env python3

import asyncio
import httpx
import json
from datetime import datetime
import sys

# Backend URL from frontend environment
BACKEND_URL = "https://grudgesports.preview.emergentagent.com/api"

class TestUnreadChatCounts:
    def __init__(self):
        self.alice_token = None
        self.bob_token = None
        self.team_id = None
        self.alice_user_id = None
        self.bob_user_id = None
        
    async def run_tests(self):
        """Run all unread chat counts tests"""
        print("🧪 TESTING UNREAD CHAT COUNTS FEATURE")
        print("=" * 50)
        
        try:
            # Step 1: Register users
            await self.test_user_registration()
            
            # Step 2: Create team with alice
            await self.test_team_creation()
            
            # Step 3: Add bob to team
            await self.test_team_join()
            
            # Step 4: Alice sends chat message
            await self.test_send_chat_message()
            
            # Step 5: Test unread counts for bob (should be 1)
            await self.test_unread_counts_before_read()
            
            # Step 6: Mark chat as read for bob
            await self.test_mark_chat_read()
            
            # Step 7: Test unread counts for bob again (should be 0)
            await self.test_unread_counts_after_read()
            
            print("\n🎉 ALL UNREAD CHAT COUNTS TESTS PASSED!")
            return True
            
        except Exception as e:
            print(f"\n❌ TEST FAILED: {e}")
            return False
    
    async def test_user_registration(self):
        """Test user registration for alice and bob"""
        print("\n1️⃣ Testing User Registration...")
        
        # Generate unique timestamps for users
        timestamp = datetime.now().strftime("%H%M%S")
        
        async with httpx.AsyncClient() as client:
            # Register Alice
            alice_data = {
                "name": f"Alice Unread {timestamp}",
                "email": f"alice_unread_{timestamp}@test.com",
                "password": "password123",
                "dupr_rating": 4.0
            }
            
            response = await client.post(f"{BACKEND_URL}/auth/register", json=alice_data)
            if response.status_code != 200:
                raise Exception(f"Alice registration failed: {response.status_code} - {response.text}")
            
            alice_result = response.json()
            self.alice_token = alice_result["session_token"]
            self.alice_user_id = alice_result["user_id"]
            print(f"✅ Alice registered: {alice_result['name']} ({alice_result['user_id']})")
            
            # Register Bob
            bob_data = {
                "name": f"Bob Unread {timestamp}",
                "email": f"bob_unread_{timestamp}@test.com", 
                "password": "password123",
                "dupr_rating": 3.5
            }
            
            response = await client.post(f"{BACKEND_URL}/auth/register", json=bob_data)
            if response.status_code != 200:
                raise Exception(f"Bob registration failed: {response.status_code} - {response.text}")
            
            bob_result = response.json()
            self.bob_token = bob_result["session_token"]
            self.bob_user_id = bob_result["user_id"]
            print(f"✅ Bob registered: {bob_result['name']} ({bob_result['user_id']})")
    
    async def test_team_creation(self):
        """Test team creation by Alice"""
        print("\n2️⃣ Testing Team Creation...")
        
        async with httpx.AsyncClient() as client:
            team_data = {
                "name": f"Unread Test Team {datetime.now().strftime('%H%M%S')}"
            }
            
            response = await client.post(
                f"{BACKEND_URL}/teams",
                json=team_data,
                headers={"Authorization": f"Bearer {self.alice_token}"}
            )
            
            if response.status_code != 200:
                raise Exception(f"Team creation failed: {response.status_code} - {response.text}")
            
            team_result = response.json()
            self.team_id = team_result["team_id"]
            print(f"✅ Team created: {team_result['name']} ({self.team_id})")
            print(f"   Invite code: {team_result['invite_code']}")
            
            return team_result["invite_code"]
    
    async def test_team_join(self):
        """Test Bob joining Alice's team"""
        print("\n3️⃣ Testing Team Join Process...")
        
        # First get the team to get invite code
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{BACKEND_URL}/teams/{self.team_id}",
                headers={"Authorization": f"Bearer {self.alice_token}"}
            )
            
            if response.status_code != 200:
                raise Exception(f"Failed to get team: {response.status_code} - {response.text}")
            
            team = response.json()
            invite_code = team["invite_code"]
            
            # Bob requests to join
            join_data = {"invite_code": invite_code}
            response = await client.post(
                f"{BACKEND_URL}/teams/join-request",
                json=join_data,
                headers={"Authorization": f"Bearer {self.bob_token}"}
            )
            
            if response.status_code != 200:
                raise Exception(f"Join request failed: {response.status_code} - {response.text}")
            
            print("✅ Bob sent join request")
            
            # Get join requests
            response = await client.get(
                f"{BACKEND_URL}/teams/{self.team_id}/join-requests",
                headers={"Authorization": f"Bearer {self.alice_token}"}
            )
            
            if response.status_code != 200:
                raise Exception(f"Failed to get join requests: {response.status_code} - {response.text}")
            
            requests = response.json()
            if not requests:
                raise Exception("No join requests found")
            
            request_id = requests[0]["request_id"]
            
            # Alice approves the request
            approve_data = {"action": "approve"}
            response = await client.post(
                f"{BACKEND_URL}/teams/{self.team_id}/join-requests/{request_id}/respond",
                json=approve_data,
                headers={"Authorization": f"Bearer {self.alice_token}"}
            )
            
            if response.status_code != 200:
                raise Exception(f"Join approval failed: {response.status_code} - {response.text}")
            
            print("✅ Alice approved Bob's join request")
            
            # Verify Bob is now a team member
            response = await client.get(
                f"{BACKEND_URL}/teams/{self.team_id}",
                headers={"Authorization": f"Bearer {self.bob_token}"}
            )
            
            if response.status_code != 200:
                raise Exception(f"Bob cannot access team: {response.status_code} - {response.text}")
            
            team = response.json()
            bob_member = next((m for m in team["members"] if m["user_id"] == self.bob_user_id), None)
            if not bob_member:
                raise Exception("Bob is not a team member")
            
            print(f"✅ Bob is now a team member with role: {bob_member['role']}")
    
    async def test_send_chat_message(self):
        """Test Alice sending a chat message to team chat"""
        print("\n4️⃣ Testing Chat Message Sending...")
        
        async with httpx.AsyncClient() as client:
            message_data = {
                "content": f"Hello team! This is a test message for unread counts at {datetime.now().strftime('%H:%M:%S')}"
            }
            
            response = await client.post(
                f"{BACKEND_URL}/chats/team/{self.team_id}/messages",
                json=message_data,
                headers={"Authorization": f"Bearer {self.alice_token}"}
            )
            
            if response.status_code != 200:
                raise Exception(f"Failed to send message: {response.status_code} - {response.text}")
            
            message_result = response.json()
            print(f"✅ Alice sent message: '{message_result['content'][:50]}...'")
            print(f"   Message ID: {message_result['message_id']}")
            
            return message_result["message_id"]
    
    async def test_unread_counts_before_read(self):
        """Test unread counts for Bob before marking as read (should be 1)"""
        print("\n5️⃣ Testing Unread Counts Before Read...")
        
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{BACKEND_URL}/chats/unread-counts",
                headers={"Authorization": f"Bearer {self.bob_token}"}
            )
            
            if response.status_code != 200:
                raise Exception(f"Failed to get unread counts: {response.status_code} - {response.text}")
            
            unread_data = response.json()
            print(f"✅ Unread counts response: {json.dumps(unread_data, indent=2)}")
            
            # Check total unread count
            total_unread = unread_data.get("total_unread", 0)
            if total_unread != 1:
                raise Exception(f"Expected total_unread=1, got {total_unread}")
            
            # Check team chat unread count
            team_chat_key = f"team:{self.team_id}"
            counts = unread_data.get("counts", {})
            team_unread = counts.get(team_chat_key, 0)
            
            if team_unread != 1:
                raise Exception(f"Expected team chat unread=1, got {team_unread}")
            
            print(f"✅ Correct unread counts: total={total_unread}, team_chat={team_unread}")
            return unread_data
    
    async def test_mark_chat_read(self):
        """Test marking team chat as read for Bob"""
        print("\n6️⃣ Testing Mark Chat as Read...")
        
        async with httpx.AsyncClient() as client:
            response = await client.post(
                f"{BACKEND_URL}/chats/team/{self.team_id}/mark-read",
                headers={"Authorization": f"Bearer {self.bob_token}"}
            )
            
            if response.status_code != 200:
                raise Exception(f"Failed to mark chat as read: {response.status_code} - {response.text}")
            
            result = response.json()
            print(f"✅ Chat marked as read: {result['message']}")
            return result
    
    async def test_unread_counts_after_read(self):
        """Test unread counts for Bob after marking as read (should be 0)"""
        print("\n7️⃣ Testing Unread Counts After Read...")
        
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{BACKEND_URL}/chats/unread-counts",
                headers={"Authorization": f"Bearer {self.bob_token}"}
            )
            
            if response.status_code != 200:
                raise Exception(f"Failed to get unread counts: {response.status_code} - {response.text}")
            
            unread_data = response.json()
            print(f"✅ Unread counts after read: {json.dumps(unread_data, indent=2)}")
            
            # Check total unread count
            total_unread = unread_data.get("total_unread", 0)
            if total_unread != 0:
                raise Exception(f"Expected total_unread=0 after read, got {total_unread}")
            
            # Check team chat unread count
            team_chat_key = f"team:{self.team_id}"
            counts = unread_data.get("counts", {})
            team_unread = counts.get(team_chat_key, 0)
            
            if team_unread != 0:
                raise Exception(f"Expected team chat unread=0 after read, got {team_unread}")
            
            print(f"✅ Correct unread counts after read: total={total_unread}, team_chat={team_unread}")
            return unread_data

async def main():
    """Main test runner"""
    print("🚀 STARTING UNREAD CHAT COUNTS TESTING")
    print(f"Backend URL: {BACKEND_URL}")
    print("=" * 60)
    
    tester = TestUnreadChatCounts()
    success = await tester.run_tests()
    
    if success:
        print("\n" + "=" * 60)
        print("🎉 ALL TESTS COMPLETED SUCCESSFULLY!")
        print("✅ Unread chat counts feature is working correctly")
        sys.exit(0)
    else:
        print("\n" + "=" * 60)
        print("❌ TESTS FAILED!")
        print("🔍 Check the error messages above for details")
        sys.exit(1)

if __name__ == "__main__":
    asyncio.run(main())