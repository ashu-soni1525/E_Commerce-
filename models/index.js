const mongoose = require('mongoose')
async function initialize (msg) {
  try {
    const srv = `mongodb+srv://${process.env.MONGO_USERNAME}:${process.env.MONGO_PASSWORD}@${process.env.MONGO_SERVER}/${process.env.MONGO_DATABASE}?retryWrites=true&w=majority`
    await mongoose.connect(srv, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    })

    console.log('+ MongoDB is connected!! +', srv)
  } catch (error) {
    console.log('error', error)
    console.error(error)
  }
}

module.exports.initialize = initialize
