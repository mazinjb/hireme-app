const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  'https://ocfbezjaldobrnpasaqh.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9jZmJlemphbGRvYnJucGFzYXFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU5Njc4ODIsImV4cCI6MjA5MTU0Mzg4Mn0.BRHXPjVRr5hckaIHt5gklZFjWXcNVcZRphb4rxwF3ZE'
);

async function test() {
  const { data, error } = await supabase.functions.invoke('get-fyp-feed');
  
  console.log("Data:", data);
  if (error) {
      console.log("Error object keys:", Object.keys(error));
      console.log("Error message:", error.message);
      console.log("Error name:", error.name);
      if (error.context) {
          console.log("Has context:", !!error.context);
          if (error.context.text) {
              console.log("Text:", await error.context.text().catch(e => e.message));
          } else if (typeof error.context === 'object' && error.context.blob) {
              const b = await error.context.blob();
              console.log("Blob text:", await b.text());
          } else {
              console.log("Context JSON:", JSON.stringify(error.context));
          }
      } else {
           console.log("No context object attached.");
      }
  }
}

test();
